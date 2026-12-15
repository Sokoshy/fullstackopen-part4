const assert = require('node:assert')
const { test, after, beforeEach, describe } = require('node:test')
const mongoose = require('mongoose')
const supertest = require('supertest')
const app = require('../app')
const helper = require('./test_helper')
const Blog = require('../models/blog')
const User = require('../models/user')

const api = supertest(app)

// real login through the API: returns a fresh Bearer token
const getToken = async (user = helper.initialUser) => {
  const response = await api.post('/api/login').send(user)
  return response.body.token
}

describe('when there is initially some blogs saved', () => {
  beforeEach(async () => {
    await Blog.deleteMany({})
    await User.deleteMany({})
    await helper.createInitialUser()

    await Blog.insertMany(helper.initialBlogs)
  })

  test('blogs are returned as json', async () => {
    await api
      .get('/api/blogs')
      .expect(200)
      .expect('Content-Type', /application\/json/)
  })

  test('all blogs are returned', async () => {
    const response = await api.get('/api/blogs')

    assert.strictEqual(response.body.length, helper.initialBlogs.length)
  })

  test('a specific blog is within the returned blogs', async () => {
    const response = await api.get('/api/blogs')

    const titles = response.body.map((e) => e.title)
    const authors = response.body.map((e) => e.author)
    const links = response.body.map((e) => e.url)
    const likes = response.body.map((e) => e.likes)

    assert(titles.includes('First class tests'))
    assert(authors.includes('Robert C. Martin'))
    assert(
      links.includes(
        'http://blog.cleancoder.com/uncle-bob/2017/05/05/TestDefinitions.html',
      ),
    )
    assert(likes.includes(10))
  })

  test('the unique identifier of the blogs is named id', async () => {
    const response = await api.get('/api/blogs')

    response.body.forEach((blog) => {
      assert(blog.id, 'chaque blog doit exposer un id')
      assert.strictEqual(blog._id, undefined, 'pas de _id dans la réponse')
    })
  })

  describe('viewing a specific blog', () => {
    test('succeeds with a valid id', async () => {
      const blogsAtStart = await helper.blogsInDb()
      const blogToView = blogsAtStart[3]

      const resultBlog = await api
        .get(`/api/blogs/${blogToView.id}`)
        .expect(200)
        .expect('Content-Type', /application\/json/)

      assert.deepStrictEqual(resultBlog.body, blogToView)
    })
  })

  describe('addition of a new blog', () => {
    let token

    beforeEach(async () => {
      token = await getToken()
    })

    test('succeeds with valid data', async () => {
      const newBlog = {
        title: 'The Joel Test',
        author: 'Joel Spolsky',
        url: 'https://www.joelonsoftware.com/2000/08/09/the-joel-test/',
        likes: 5,
      }

      await api
        .post('/api/blogs')
        .set('Authorization', `Bearer ${token}`)
        .send(newBlog)
        .expect(201)
        .expect('Content-Type', /application\/json/)

      const blogsAtEnd = await helper.blogsInDb()
      assert.strictEqual(blogsAtEnd.length, helper.initialBlogs.length + 1)

      const titles = blogsAtEnd.map((b) => b.title)
      const authors = blogsAtEnd.map((b) => b.author)
      const likes = blogsAtEnd.map((b) => b.likes)

      assert(titles.includes('The Joel Test'))
      assert(authors.includes('Joel Spolsky'))
      assert(likes.includes(5))
    })

    test('succeeds with 0 likes if likes is missing', async () => {
      const newBlog = {
        title: 'No likes',
        author: 'Anonymous',
        url: 'https://example.com/no-likes',
      }

      await api
        .post('/api/blogs')
        .set('Authorization', `Bearer ${token}`)
        .send(newBlog)
        .expect(201)
        .expect('Content-Type', /application\/json/)

      const blogsAtEnd = await helper.blogsInDb()
      const added = blogsAtEnd.find((b) => b.title === 'No likes')

      assert.strictEqual(added.likes, 0)
    })

    test('fails with status code 400 if title is missing', async () => {
      const newBlog = {
        author: 'Joel Spolsky',
        url: 'https://www.joelonsoftware.com/2000/08/09/the-joel-test/',
        likes: 5,
      }

      await api
        .post('/api/blogs')
        .set('Authorization', `Bearer ${token}`)
        .send(newBlog)
        .expect(400)

      const blogsAtEnd = await helper.blogsInDb()

      assert.strictEqual(blogsAtEnd.length, helper.initialBlogs.length)
    })

    test('fails with status code 400 if url is missing', async () => {
      const newBlog = {
        title: 'The Joel Test',
        author: 'Joel Spolsky',
        likes: 5,
      }

      await api
        .post('/api/blogs')
        .set('Authorization', `Bearer ${token}`)
        .send(newBlog)
        .expect(400)

      const blogsAtEnd = await helper.blogsInDb()

      assert.strictEqual(blogsAtEnd.length, helper.initialBlogs.length)
    })

    test('fails with status code 401 on creation if no token is provided', async () => {
      const newBlog = {
        title: 'No token',
        author: 'Anonymous',
        url: 'https://example.com/no-token',
      }

      const blogsAtStart = await helper.blogsInDb()

      await api.post('/api/blogs').send(newBlog).expect(401)

      const blogsAtEnd = await helper.blogsInDb()

      assert.strictEqual(blogsAtEnd.length, blogsAtStart.length)
    })
  })

  describe('updating a blog', () => {
    test('succeeds with a valid id and updates the likes', async () => {
      const blogsAtStart = await helper.blogsInDb()
      const blogToUpdate = blogsAtStart[0]
      const newLikes = { likes: blogToUpdate.likes + 1 }

      const updatedBlog = await api
        .put(`/api/blogs/${blogToUpdate.id}`)
        .send(newLikes)
        .expect(200)
        .expect('Content-Type', /application\/json/)

      assert.strictEqual(updatedBlog.body.likes, newLikes.likes)

      const blogsAtEnd = await helper.blogsInDb()
      const blogInDb = blogsAtEnd.find((b) => b.id === blogToUpdate.id)

      assert.strictEqual(blogInDb.likes, newLikes.likes)
      assert.strictEqual(blogInDb.title, blogToUpdate.title)
      assert.strictEqual(blogsAtEnd.length, helper.initialBlogs.length)
    })
  })

  describe('deletion of a blog', () => {
    let token

    beforeEach(async () => {
      token = await getToken()
    })

    const createBlog = async (newBlog) => {
      const response = await api
        .post('/api/blogs')
        .set('Authorization', `Bearer ${token}`)
        .send(newBlog)
        .expect(201)

      return response.body
    }

    test('succeeds with status code 204 if the user is the creator', async () => {
      const blogToDelete = await createBlog({
        title: 'To be deleted',
        author: 'Anonymous',
        url: 'https://example.com/to-be-deleted',
      })

      const blogsAtStart = await helper.blogsInDb()

      await api
        .delete(`/api/blogs/${blogToDelete.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(204)

      const blogsAtEnd = await helper.blogsInDb()
      const ids = blogsAtEnd.map((b) => b.id)

      assert(!ids.includes(blogToDelete.id))
      assert.strictEqual(blogsAtEnd.length, blogsAtStart.length - 1)
    })

    test('fails with status code 401 on delete if no token is provided', async () => {
      const blogToDelete = await createBlog({
        title: 'Tokenless delete',
        author: 'Anonymous',
        url: 'https://example.com/tokenless',
      })

      const blogsAtStart = await helper.blogsInDb()

      await api.delete(`/api/blogs/${blogToDelete.id}`).expect(401)

      const blogsAtEnd = await helper.blogsInDb()
      assert.strictEqual(blogsAtEnd.length, blogsAtStart.length)
    })

    test('fails with status code 401 if the user is not the creator', async () => {
      const blogToDelete = await createBlog({
        title: 'Somebody else blog',
        author: 'Anonymous',
        url: 'https://example.com/somebody-else',
      })

      const otherUser = {
        username: 'otheruser',
        name: 'Other User',
        password: 'salainen',
      }

      await api.post('/api/users').send(otherUser).expect(201)
      const otherToken = await getToken(otherUser)

      await api
        .delete(`/api/blogs/${blogToDelete.id}`)
        .set('Authorization', `Bearer ${otherToken}`)
        .expect(401)

      const blogsAtEnd = await helper.blogsInDb()
      assert(blogsAtEnd.map((b) => b.id).includes(blogToDelete.id))
    })
  })
})

describe('when there is initially one user in db', () => {
  beforeEach(async () => {
    await User.deleteMany({})
    await helper.createInitialUser()
  })

  test('creation succeeds with a fresh username', async () => {
    const usersAtStart = await helper.usersInDb()

    const newUser = {
      username: 'tvirtanen',
      name: 'Tiina Virtanen',
      password: 'hemmetinhyva',
    }

    await api
      .post('/api/users')
      .send(newUser)
      .expect(201)
      .expect('Content-Type', /application\/json/)

    const usersAtEnd = await helper.usersInDb()
    assert.strictEqual(usersAtEnd.length, usersAtStart.length + 1)

    const usernames = usersAtEnd.map(u => u.username)
    assert(usernames.includes(newUser.username))
  })

  test('creation fails with proper statuscode and message if username already taken', async () => {
    const usersAtStart = await helper.usersInDb()

    const newUser = {
      username: 'root',
      name: 'Superuser',
      password: 'secret42',
    }

    const result = await api
      .post('/api/users')
      .send(newUser)
      .expect(400)
      .expect('Content-Type', /application\/json/)

    const usersAtEnd = await helper.usersInDb()
    assert(result.body.error.includes('expected `username` to be unique'))

    assert.strictEqual(usersAtEnd.length, usersAtStart.length)
  })

  const invalidUsers = [
    {
      reason: 'username is missing',
      user: { name: 'No Username', password: 'salainen' },
    },
    {
      reason: 'username is shorter than 3 characters',
      user: { username: 'ab', name: 'Short Username', password: 'salainen' },
    },
    {
      reason: 'password is missing',
      user: { username: 'nopassword', name: 'No Password' },
    },
    {
      reason: 'password is shorter than 3 characters',
      user: { username: 'shortpassword', name: 'Short Password', password: 'ab' },
    },
  ]

  for (const { reason, user } of invalidUsers) {
    test(`creation fails with status code 400 and an error message if ${reason}`, async () => {
      const usersAtStart = await helper.usersInDb()

      const result = await api
        .post('/api/users')
        .send(user)
        .expect(400)
        .expect('Content-Type', /application\/json/)

      assert.strictEqual(typeof result.body.error, 'string')
      assert(result.body.error.length > 0)

      // no invalid user was stored
      const usersAtEnd = await helper.usersInDb()
      assert.strictEqual(usersAtEnd.length, usersAtStart.length)
    })
  }
})

after(async () => {
  await mongoose.connection.close()
})
